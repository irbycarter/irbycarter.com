import { useMemo, useState } from 'react';
import { cardParts, difficultyNames, evaluate, options, ranks, seatCounts, type HandRecord, type Table } from '../lib/poker';
import { callPrice, showdownOdds } from '../lib/odds';
import { displayPoints, handChoices, roundBlinds, roundNames, standings, type Tournament } from '../lib/tourney';

export function SeatSelect({id,value,onChange,disabled=false}:{id:string;value:number;onChange:(n:number)=>void;disabled?:boolean}) {
  return <select id={id} value={value} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}>{seatCounts.map(n=><option key={n} value={n}>{n} players</option>)}</select>;
}

export function Controls({mode,size,setSize,difficulty,setDifficulty,hands,setHands,started,playing,reset}:{mode:'solo'|'tourney';size:number;setSize:(n:number)=>void;difficulty:number;setDifficulty:(n:number)=>void;hands:number;setHands:(n:number)=>void;started:boolean;playing:boolean;reset:()=>void}) {
  const isTourney = mode==='tourney';
  return <div className="settings">
    <div><label htmlFor="player-count">{isTourney?'Seats per opening table':'Table size'}</label><SeatSelect id="player-count" value={size} disabled={started} onChange={setSize}/></div>
    {isTourney && <div><label htmlFor="round-length">Hands per round</label><select id="round-length" value={hands} disabled={started} onChange={e=>setHands(Number(e.target.value))}>{handChoices.map(n=><option key={n} value={n}>{n} hands</option>)}</select></div>}
    <div className="difficulty">
      <label htmlFor="difficulty">Difficulty <strong>{difficultyNames[difficulty]}</strong></label>
      <div className="difficulty-track">
        <input aria-valuetext={difficultyNames[difficulty]} id="difficulty" type="range" min={0} max={difficultyNames.length-1} step={1} value={difficulty} disabled={playing} onChange={e=>setDifficulty(Number(e.target.value))}/>
        <div className="difficulty-notches" aria-hidden="true">{difficultyNames.map((name,i)=><span key={name} className={i===difficulty?'selected':''}/>)}</div>
      </div>
      <div className="difficulty-ends" aria-hidden="true"><span>Mark</span><span>Shark</span></div>
    </div>
    {started && !playing && <button className="button outline reset" onClick={reset}>{isTourney?'New tournament':'New practice table'}</button>}
  </div>;
}

const percent = (amount:number) => `${(amount*100).toFixed(1)}%`;

function quickRead(cards:number[],board:number[],opponents:number) {
  const [a,b] = cards.map(cardParts);
  if (!board.length) {
    if (a.value===b.value) return 'Pocket pair. You start with a made pair, but the board can give someone a better hand.';
    if (Math.max(a.value,b.value)<=9) return a.suit===b.suit
      ? 'Low suited cards. A flush is possible, but a single pair may be weak.'
      : 'Low, unpaired cards. You’ll usually need help from the board.';
    if (Math.min(a.value,b.value)>=10) return 'Two high cards. Pairing either card can give you a strong pair.';
    if (a.suit===b.suit) return 'Suited cards. You have a chance to make a flush if enough cards of your suit appear.';
    if (Math.abs(a.value-b.value)<=1) return 'Connected cards. Nearby ranks give you more ways to make a straight.';
    return 'High card with a weaker second card. If you make a pair, your kicker can matter.';
  }
  const score = evaluate([...cards,...board]);
  const boardScore = evaluate(board);
  if (board.length===5 && score.every((value,i)=>value===boardScore[i])) {
    return 'You’re playing the board. Any opponent can match those five cards or make a stronger hand.';
  }
  if (score[0]===0 && board.length<5) {
    const all = [...cards,...board].map(cardParts);
    if ([0,1,2,3].some(suit=>all.filter(card=>card.suit===suit).length===4)) {
      return 'Flush draw. One more card of that suit makes a flush.';
    }
    return 'High card only. The remaining cards can improve your hand.';
  }
  return `${ranks[score[0]]}. ${opponents>1?'To win outright, you have to beat every player still in.':'To win outright, your best five cards must beat your opponent’s.'}`;
}

export function HandHistory({current,entries}:{current:Table|null;entries:HandRecord[]}) {
  return <section className="history-panel" aria-label="Hand history">
    <h2>Hand history</h2>
    {current && <div className="current-history"><h3>Hand {current.hand} in progress</h3><ol>{current.log.map((event,i)=><li key={`${i}-${event}`}>{event}</li>)}</ol></div>}
    {!current && !entries.length && <p>Blinds, bets, and results will appear here.</p>}
    {entries.length>0 && <div className="history-entries">{entries.map(entry=><details key={`${entry.round ?? ''}-${entry.hand}`}>
      <summary><span><strong>{entry.round && `${entry.round} · `}Hand {entry.hand}</strong><span>{entry.awards.length ? entry.awards.join(' / ') : 'Hand complete'}</span></span></summary>
      <ol aria-label={`Hand ${entry.hand} action in order`}>{[...entry.log].reverse().map((event,i)=><li key={i}>{event}</li>)}</ol>
    </details>)}</div>}
  </section>;
}

export function OddsPanel({table,seat}:{table:Table|null; seat:number}) {
  const [open,setOpen] = useState(false);
  const [readOpen,setReadOpen] = useState(false);
  const current = table?.seats[seat];
  const opponents = table ? table.seats.filter((p,i)=>i!==seat && !p.folded).length : 0;
  const cards = current?.cards.join(',') ?? '';
  const board = table?.board.join(',') ?? '';
  const inPlay = !!table && table.turn>=0 && !current?.folded && opponents>0;
  const odds = useMemo(()=>cards && inPlay ? showdownOdds(cards.split(',').map(Number),board?board.split(',').map(Number):[],opponents) : null,[cards,board,inPlay,opponents]);
  const call = table?.turn===seat ? options(table,seat).call : 0;
  const price = table && call ? callPrice(table,seat,call) : null;

  return <section className="odds-panel">
    <div className="side-head"><h2>Live odds</h2><button className="toggle odds-toggle" aria-expanded={open} aria-controls="odds-explanation" aria-label={open?'Hide odds explanation':'Explain the odds'} onClick={()=>setOpen(!open)}>ⓘ</button></div>
    {odds ? <><div className="odds-grid"><button type="button" className="win-odds" aria-expanded={readOpen} aria-controls="odds-quick-read" onClick={()=>setReadOpen(!readOpen)}><strong>{percent(odds.win)}</strong><span>Win <span aria-hidden="true">⌄</span></span></button><div><strong>{percent(odds.tie)}</strong><span>Split</span></div><div><strong>{percent(odds.lose)}</strong><span>Lose</span></div></div><p>Against {opponents} {opponents===1?'opponent':'opponents'} at showdown</p>{readOpen && table && current && <p className="odds-quick-read" id="odds-quick-read">{quickRead(current.cards,table.board,opponents)}</p>}</> : <p>{current?.folded?'You folded. Odds resume when the next hand is dealt.':table?'This hand is complete. Deal again to see new odds.':'Deal a hand to see your chances update as cards come out and players fold.'}</p>}
    {open && <div id="odds-explanation" className="odds-explanation">
      {odds && <><p><strong>{percent(odds.equity)} showdown equity.</strong> This is your average share of the pot. A win counts in full, a two-way split counts as half, and a loss counts as zero.</p>
      <p>We leave out your cards and the face-up board, then {odds.exact ? `check all ${odds.trials.toLocaleString('en-US')} possible opposing hands` : `simulate ${odds.trials.toLocaleString('en-US')} deals of the missing cards`}. Each deal compares the best five cards for everyone still in.</p></>}
      {price && <p><strong>{percent(price.threshold)} break-even call.</strong> Divide the ${call} call by the ${price.eligiblePot+call} you can contest after calling. For example, calling $5 into a $15 pot needs 25% equity, assuming there’s no more betting.</p>}
      <p>These odds assume random opponent cards and everyone sees the showdown. They ignore betting tells, future bets, and the chance your opponents fold.</p>
    </div>}
  </section>;
}

export function TournamentBoard({tournament,size,hands}:{tournament:Tournament|null;size:number;hands:number}) {
  const [selected,setSelected] = useState(0);
  const stage = tournament?.stage ?? 0;
  const matchIndex = selected < (tournament?.matches.length ?? 0) ? selected : 0;
  const match = tournament?.matches[matchIndex];
  return <section className="tourney-panel">
    <div className="side-head"><h2>Tournament</h2><span className="hand-label">{roundNames[stage]}</span></div>
    <p>{size*4} entrants across four opening tables. The top two at each table advance to the semifinals, then the final.</p>
    <p>Play {tournament?.hands ?? hands} hands per round. Winning the main pot earns a point. Ties split the point. Standings break ties by outright wins, then a random draw set at entry.</p>
    <div className="round-strip">{roundNames.map((name,i)=><div key={name} className={i===stage?'current-round':''}><strong>{name}</strong><span>${roundBlinds[i][0]} / ${roundBlinds[i][1]}</span></div>)}</div>
    {tournament && match && <>
      <label htmlFor="standings-table">Table standings</label>
      <select id="standings-table" value={matchIndex} onChange={e=>setSelected(Number(e.target.value))}>{tournament.matches.map((_,i)=><option key={i} value={i}>{i===tournament.heroTable?'Your table':`Table ${i+1}`}</option>)}</select>
      <p>Hands scored {match.table?.hand ?? 0} of {tournament.hands}</p>
      <table className="standings"><thead><tr><th scope="col">Player</th><th scope="col">Points</th></tr></thead><tbody>{standings(match.entrants).map((entrant,i)=><tr key={entrant.seed} className={entrant.seed===0?'hero-standing':''}><td>{i+1}. {entrant.name}</td><td>{displayPoints(entrant.points)}</td></tr>)}</tbody></table>
    </>}
  </section>;
}
