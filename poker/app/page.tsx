import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { act, bestFive, cardParts, completedHand, deal, defaultDifficulty, evaluate, options, playBot, pot, practiceNames, ranks, streets, type Action, type HandRecord, type Table } from '../lib/poker';
import type { RoomView } from '../lib/room';

import { callPrice, review, showdownOdds, type Decision } from '../lib/odds';
import { advanceRound, completeHand, newTournament, roundBlinds, roundNames, standings, type Tournament } from '../lib/tourney';
import { Controls, HandHistory, OddsPanel, SeatSelect, TournamentBoard } from './training';

type Mode = 'solo'|'friends'|'tourney';
const defaultBlinds = [2,5];
const symbols = ['♠','♥','♣','♦'];
const faces:Record<number,string> = {11:'J',12:'Q',13:'K',14:'A'};
const chips = [1,5,10,20,50,100];
const rankingExamples = ['A♠ J♦ 9♣ 6♥ 3♠','Q♠ Q♦','Q♠ Q♦ 9♣ 9♥','Q♠ Q♦ Q♣','9♠ 8♦ 7♣ 6♥ 5♠','K♥ J♥ 8♥ 5♥ 2♥','Q♠ Q♦ Q♣ 9♥ 9♠','Q♠ Q♦ Q♣ Q♥','9♥ 8♥ 7♥ 6♥ 5♥'];
const appPath = import.meta.env.BASE_URL;
const roomEndpoint = import.meta.env.VITE_POKER_ROOM_ENDPOINT || `${appPath}api/room`;

function inviteUrl(code: string) {
  const url = new URL(appPath, location.origin);
  url.searchParams.set('table', code);
  return url;
}

function Card({value,back=false,winning=false}:{value?:number;back?:boolean;winning?:boolean}) {
  if (value === undefined) return <span className={back ? 'card back' : 'card empty'} aria-label={back?'Hidden card':'Undealt card'}>{back ? '♠' : ''}</span>;
  const {value:rank,suit} = cardParts(value);
  return <span className={`card ${suit%2 ? 'red' : ''} ${winning?'winning-card':''}`} aria-label={`${faces[rank]??rank} of ${['spades','hearts','clubs','diamonds'][suit]}${winning?', winning card':''}`}><span>{faces[rank]??rank}</span><b>{symbols[suit]}</b></span>;
}

function SeatCard({table,index,me,position,names,winner,winningCards,upper}:{table:Table|null;index:number;me:number;position:CSSProperties;names:string[];upper:boolean;winner?:string;winningCards?:number[]}) {
  const seat = table?.seats[index];
  const mine = me === index;
  const active = table?.turn === index;
  const cards = mine || (table?.showdown && !seat?.folded) ? seat?.cards : undefined;
  const name = seat?.name ?? names[index];
  return <div style={position} className={`seat ${upper?'upper-seat':''} ${mine?'hero-seat':''} ${active?'active':''} ${seat?.folded?'folded':''} ${winner?'winner-seat':''}`}>
    {table && <div className="hole">{cards?.length ? cards.map(card => <Card key={card} value={card} winning={winningCards?.includes(card)}/>) : !seat?.folded && <><Card back/><Card back/></>}</div>}
    <div className="seat-info">
      <span className={`avatar tone-${index%4}`}>{name.slice(0,1).toUpperCase()}</span>
      <div className="seat-text"><strong title={name} aria-label={mine?`${name}, your seat`:undefined}>{name}</strong><span>${seat?.stack ?? 200}</span></div>
      {table?.dealer === index && <span className="dealer" title="Dealer button" aria-label="Dealer button">D</span>}
    </div>
    {(winner || seat?.note) && <span className={winner?'seat-note winner-note':'seat-note'}>{winner ?? seat?.note}</span>}
  </div>;
}

// Each arc has room for a full pair of cards at the smallest table width.
const seatPositions = {
  bottom: [50,84],
  lowerLeft: [25,78],
  left: [11,59],
  upperLeft: [25,18],
  top: [50,16],
  upperRight: [75,18],
  right: [89,59],
  lowerRight: [75,78],
} as const;

const seatLayout: Record<number,(keyof typeof seatPositions)[]> = {
  2: ['bottom','top'],
  3: ['bottom','upperLeft','upperRight'],
  4: ['bottom','left','top','right'],
  5: ['bottom','lowerLeft','upperLeft','upperRight','lowerRight'],
  6: ['bottom','lowerLeft','upperLeft','top','upperRight','lowerRight'],
  7: ['bottom','lowerLeft','left','upperLeft','upperRight','right','lowerRight'],
  8: ['bottom','lowerLeft','left','upperLeft','top','upperRight','right','lowerRight'],
};

function PokerTable({table,me,names}:{table:Table|null;me:number;names:string[]}) {
  const count = table?.seats.length ?? names.length;
  const mainWinners = table?.pots?.[0]?.winners ?? [];
  const winners = table?.turn===-1 ? table.seats.flatMap((seat,index)=>
    (table.paidOut?.[index] ?? Number(table.awards.some(award=>award.startsWith(`${seat.name} wins $`))))>0 ? [index] : []) : [];
  const hands = new Map(winners.map(index=>[index,table?.showdown ? bestFive(table.board,table.seats[index].cards) : []]));
  const boardWinners = (mainWinners.length ? mainWinners : winners).map(index=>hands.get(index) ?? []);
  return <div className="felt" aria-label="Poker table">
    <div className="rail"/>
    {seatLayout[count].map((seat,i)=>{
      const index = (i+me)%count;
      const [x,y] = seatPositions[seat];
      const position = {'--seat-x':`${x}%`,'--seat-y':`${y}%`} as CSSProperties;
      const upper = y<50;
      const winner = winners.includes(index) ?
        mainWinners.length && !mainWinners.includes(index) ? 'Side pot winner' : mainWinners.length>1 ? 'Split pot winner' : 'Winner' : undefined;
      return <SeatCard key={index} table={table} index={index} me={me} position={position} names={names} upper={upper} winner={winner} winningCards={hands.get(index)}/>;
    })}
    <div className="pot"><span>◉</span> <strong>${table ? pot(table)-(table.returned ?? 0) : 0}</strong> <span>POT</span></div>
    <div className="center-table">
      <div className="board" aria-label="Community cards">{Array.from({length:5},(_,i)=>{
        const value = table?.board[i];
        return <Card key={i} value={value} winning={value!==undefined && boardWinners.length>0 && boardWinners.every(hand=>hand.includes(value))}/>;
      })}</div>
      <div className="street">{table ? (table.turn<0 && table.showdown ? 'Showdown' : streets[table.street]) : 'Community cards'}</div>
    </div>
  </div>;
}

function RoomLobby({room,initialCode,onSubmit,onDeal,busy,onLeave}:{room:RoomView|null;initialCode:string;onSubmit:(cmd:'create'|'join',name:string,code:string,capacity:number)=>void;onDeal:()=>void;busy:boolean;onLeave:()=>void}) {
  const [capacity,setCapacity] = useState(4);
  const [choice,setChoice] = useState<'create'|'join'>(initialCode?'join':'create');
  const [name,setName] = useState('');
  const [code,setCode] = useState(initialCode);
  const [copied,setCopied] = useState(false);
  const share = room ? inviteUrl(room.code).href : '';
  const invitation = useRef<HTMLInputElement>(null);
  async function copy() {
    try { await navigator.clipboard.writeText(share); setCopied(true); }
    catch { invitation.current?.focus(); invitation.current?.select(); }
  }
  function submit(event:FormEvent) {
    event.preventDefault();
    onSubmit(choice,name,code,capacity);
  }
  return <div className="lobby">
    <div className="lobby-mark">♣</div>
    {room ? <>
      <h2>Your friends table</h2>
      <p>Share the invite link. The host can deal once at least {room.minimum} players are seated.</p>
      <div className="invite">
        <label htmlFor="invite-link">Invite link</label>
        <div className="inline"><input id="invite-link" ref={invitation} readOnly value={share} onFocus={e=>e.target.select()}/><button className="button outline" onClick={copy}>{copied?'Copied':'Copy link'}</button></div>
      </div>
      <div className="room-code">Table code <strong>{room.code}</strong></div>
      <div className="seat-list">{Array.from({length:room.capacity},(_,i)=><div key={i}><span className={`avatar tone-${i}`}>{room.names[i]?.slice(0,1).toUpperCase()??'·'}</span>{room.names[i]??'Open seat'}{i===0 && <small>Host</small>}</div>)}</div>
      <div className="lobby-buttons">
        {room.seat===0 ? <button className="button primary" disabled={room.names.length<room.minimum||busy} onClick={onDeal}>Deal first hand</button> : <span className="quiet">Waiting for the host to deal…</span>}
        <button className="button outline" onClick={onLeave}>Back to table setup</button>
      </div>
    </> : <>
      <h2>Bring your own table talk.</h2>
      <p>Start a private table for 3–8 players. Share the link and play on your own devices while you talk in person or on a call.</p>
      <form onSubmit={submit}>
        <div className="form-tabs">
          <button type="button" aria-pressed={choice==='create'} onClick={()=>setChoice('create')}>Create table</button>
          <button type="button" aria-pressed={choice==='join'} onClick={()=>setChoice('join')}>Join table</button>
        </div>
        <label htmlFor="name">Your name</label>
        <input id="name" autoComplete="nickname" placeholder="Enter a display name" value={name} maxLength={20} required onChange={e=>setName(e.target.value)}/>
        {choice==='join' && <><label htmlFor="code">Table code</label><input id="code" autoCapitalize="characters" spellCheck={false} placeholder="10-character code" value={code} minLength={10} maxLength={10} required onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g,''))}/></>}
        {choice==='create' && <><label htmlFor="capacity">Table capacity</label><SeatSelect id="capacity" value={capacity} onChange={setCapacity}/></>}
        <button className="button primary" disabled={busy}>{busy?'Connecting…':choice==='join'?'Take a seat':'Create a private table'}</button>
      </form>
    </>}
  </div>;
}

function Rules({open,onClose}:{open:boolean;onClose:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  },[open]);
  return <dialog ref={dialog} onClose={onClose} aria-labelledby="rules-title" className="rules" onClick={event=>{
    if (event.target!==event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX<bounds.left || event.clientX>bounds.right || event.clientY<bounds.top || event.clientY>bounds.bottom) onClose();
  }}>
    <div className="rules-head">
      <h2 id="rules-title">How to play</h2>
      <button type="button" className="button outline rules-close" aria-label="Close rules" onClick={onClose}>×</button>
    </div>
    <div className="rules-body">
      <p>In Texas Hold’em, you get two private cards. Use any five of those two cards and the five shared cards to make your best hand. You can win by having the strongest hand at showdown or by having everyone fooled - fold! - by having everyone fold.</p>
      <h3>The four betting rounds</h3>
      <ol><li><strong>Preflop.</strong> Two players post the small and big blinds, then everyone gets two private cards.</li><li><strong>Flop.</strong> Three shared cards are dealt.</li><li><strong>Turn.</strong> A fourth shared card is dealt.</li><li><strong>River.</strong> The final shared card is dealt. Anyone still in after betting goes to showdown.</li></ol>
      <p><strong>Check</strong> passes when there’s nothing to call. <strong>Call</strong> matches the bet, or puts you all-in if you have fewer chips. <strong>Bet</strong> opens the wagering. <strong>Raise</strong> increases an existing bet. <strong>Fold</strong> gives up your hand and any chips you put in.</p>
      <h3>Split pots and side pots</h3>
      <p>Players split a pot when their best five cards tie, including kickers. For example, if the board shows A♠ K♦ Q♣ J♥ 10♠ and nobody can make a higher-ranked hand, everyone still eligible plays that same straight. Suits do not break ties.</p>
      <p>A $31 pot split between two players pays $16 to the first tied player clockwise from the dealer button and $15 to the other. A short all-in can win only the pot it matched. Extra matched bets form a side pot with its own eligible players and payout. Any unmatched wager goes back to the bettor.</p>
      <h3>Hand rankings <small>Strongest first</small></h3>
      <div className="rank-list">{ranks.map((rank,i)=><div key={rank}><strong>{rank}</strong><span>{rankingExamples[i]}</span></div>).reverse()}</div>
      <p className="quiet">A royal flush is an ace-high straight flush. Practice stacks start at $200 and automatically reload if you run out between hands.</p>
    </div>
  </dialog>;
}

function coaching(table:Table|null,me:number) {
  if (!table) return ['Your first hand','Select Deal first hand. You’ll have two private cards and a $200 practice stack.'];
  if (table.turn<0) return ['Hand complete',table.showdown ? 'Compare the revealed cards with the board. The strongest five-card hand wins among players eligible for that pot.' : 'When everyone else folds, the last player in takes the pot. Their private cards stay hidden.'];
  const seat = table.seats[me];
  if (seat.folded) return ['Watch the rest of the hand','You folded this hand. Follow the action until the next deal.'];
  if (!seat.stack) return ['You’re all-in','Your remaining chips are in the pot. You can win up to the amount you were able to match from each opponent.'];
  if (table.turn === me) {
    const legal = options(table,me);
    return ['Your move',legal.owed ? `It costs $${legal.call} to stay in. Call to match the bet, fold to leave the hand${legal.canRaise?', or raise to increase the stakes':''}.` : `You can check to stay in for free${legal.canRaise ? table.high ? ', or raise to increase the current bet' : ', or bet to open the wagering' : ''}.`];
  }
  return [streets[table.street],[
    'Start by looking at your two cards. A pair, high cards, or cards of the same suit can give you a stronger starting hand.',
    'Look for a pair, cards of the same suit, or cards that could form a straight.',
    'There’s one card left to come. Another round of betting starts with the fourth community card.',
    'All five community cards are visible. Work out the best five-card hand you can make.'
  ][table.street]];
}

export default function Home() {
  const [mode,setMode] = useState<Mode>('solo');
  const [playerName,setPlayerName] = useState('');
  const [solo,setSolo] = useState<Table|null>(null);
  const [tourneyHand,setTourneyHand] = useState<Table|null>(null);
  const [tournament,setTournament] = useState<Tournament|null>(null);
  const [sizes,setSizes] = useState({solo:4,tourney:4});
  const [difficulties,setDifficulties] = useState({solo:defaultDifficulty,tourney:defaultDifficulty});
  const [archives,setArchives] = useState<{solo:HandRecord[];tourney:HandRecord[]}>({solo:[],tourney:[]});
  const [hands,setHands] = useState(6);
  const [decisions,setDecisions] = useState<Partial<Record<Mode,Decision>>>({});
  const [room,setRoom] = useState<RoomView|null>(null);
  const [initialCode,setInitialCode] = useState('');
  const [token,setToken] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [disconnected,setDisconnected] = useState(false);
  const [rules,setRules] = useState(false);
  const [wager,setWager] = useState<number|null>(null);
  const [sizing,setSizing] = useState(false);
  const [coach,setCoach] = useState(true);
  const activeCode = useRef('');
  const training = mode!=='friends';
  const table = mode==='solo' ? solo : mode==='tourney' ? tourneyHand : room?.table ?? null;
  const me = mode==='friends' ? room?.seat ?? 0 : 0;
  const stage = tournament?.stage ?? 0;
  const size = mode==='friends' ? room?.capacity ?? 4 : sizes[mode];
  const difficulty = mode==='friends' ? defaultDifficulty : difficulties[mode];
  const displayName = playerName.trim().replace(/\s+/g,' ');
  const practiceBots = practiceNames.filter(name=>name.toLowerCase()!==displayName.toLowerCase()).slice(0,size-1);
  const names = mode==='tourney' && tournament ? tournament.matches[tournament.heroTable].entrants.map(player=>player.name) : [displayName||'Your seat',...practiceBots];
  const blinds = table?.blinds ?? (mode==='tourney' ? roundBlinds[stage] : defaultBlinds);
  const scored = !!tournament && !!tourneyHand && tournament.matches[tournament.heroTable].table?.hand === tourneyHand.hand;
  const roundDone = mode==='tourney' && !!tournament && scored && (tourneyHand?.hand ?? 0)>=tournament.hands;
  const place = roundDone && tournament ? standings(tournament.matches[tournament.heroTable].entrants).findIndex(p=>p.seed===0)+1 : 0;
  const canAdvance = roundDone && stage<2 && place<=2;
  const roundResult = stage===2 ? place===1 ? 'You won the tournament.' : `You finished ${['','first','second','third','fourth'][place]} in the final.` :
    canAdvance ? `You qualified for the ${roundNames[stage+1].toLowerCase()}.` : 'You were eliminated. Only the top two at each table advance.';
  const currentCode = room?.code;
  const yourTurn = table?.turn===me;
  const legal = table && yourTurn ? options(table,me) : null;
  const amount = wager ?? legal?.min ?? 0;
  const [coachTitle,coachText] = coaching(table,me);
  const ownCards = table?.seats[me]?.cards;
  const made = ownCards?.length && table ? evaluate([...ownCards,...table.board])[0] : -1;
  const finished = table?.turn===-1;
  const archive = mode==='friends' ? room?.history ?? [] : archives[mode];
  const currentRound = mode==='tourney' ? roundNames[stage] : undefined;
  const historyEntries = table && finished ? [completedHand(table,currentRound),...archive] : archive;
  const decision = decisions[mode]?.hand === table?.hand ? decisions[mode] : undefined;
  const lost = finished && !!table && (table.paidOut ? !table.paidOut[me] : !table.awards.some(award=>award.startsWith(`${table.seats[me].name} wins $`)));

  function rememberDecision(action:Action) {
    if (!table || !legal || !ownCards?.length) return;
    const opponents = table.seats.filter((seat,i)=>i!==me && !seat.folded).length;
    const odds = showdownOdds(ownCards,table.board,opponents);
    const price = callPrice(table,me,legal.call).threshold;
    setDecisions(old=>({...old,[mode]:{action,hand:table.hand,street:table.street,call:legal.call,price,opponents,odds,made}}));
  }

  function applyRoom(next:RoomView) {
    if (activeCode.current === next.code) setRoom(old => old?.code===next.code && old.revision>=next.revision ? old : next);
  }
  async function request(body: object, signal?:AbortSignal):Promise<RoomView> {
    const response = await fetch(roomEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
    if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Friends tables are temporarily unavailable.');
    const data = await response.json() as RoomView & {error?:string};
    if (!response.ok) throw new Error(data.error ?? 'Could not connect to the table.');
    return data;
  }
  useEffect(()=>{
    const url = new URL(location.href);
    const code = (url.searchParams.get('table')??'').toUpperCase();
    if (!/^[A-Z2-9]{10}$/.test(code)) return;
    setInitialCode(code);
    setMode('friends');
    const seatedToken = sessionStorage.getItem(`river-seat-${code}`);
    if (!seatedToken) return;
    activeCode.current = code;
    setToken(seatedToken);
    void request({cmd:'state',code,token:seatedToken}).then(applyRoom).catch(e=>setError(e.message));
  },[]);
  useEffect(()=>{
    if (!currentCode || !token || mode!=='friends') return;
    let active = true;
    let timer:ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const poll = async () => {
      try {
        const data = await request({cmd:'state',code:currentCode,token},controller.signal);
        if (active) { applyRoom(data); setDisconnected(false); }
      } catch {
        if (active) setDisconnected(true);
      }
      if (active) timer = setTimeout(poll,1000);
    };
    timer = setTimeout(poll,1000);
    return ()=>{ active=false; clearTimeout(timer); controller.abort(); };
  },[currentCode,token,mode]);
  useEffect(()=>{
    if (mode==='friends' || !table || table.turn<=0) return;
    const setTable = mode==='solo' ? setSolo : setTourneyHand;
    const timer = setTimeout(()=>{
      const next = structuredClone(table);
      playBot(next,difficulty,mode==='tourney'?stage:0);
      setTable(current=>current===table ? next : current);
    },430);
    return ()=>clearTimeout(timer);
  },[table,mode,difficulty,stage]);

  useEffect(()=>{
    if (!tournament || !tourneyHand || tourneyHand.turn!==-1 || scored) return;
    const next = completeHand(tournament,tourneyHand,difficulties.tourney);
    setTournament(current=>current===tournament ? next : current);
  },[tournament,tourneyHand,scored,difficulties.tourney]);

  function chooseMode(next:Mode) {
    setMode(next); setError(''); setWager(null); setSizing(false);
  }

  function resetTraining() {
    if (mode==='solo') setSolo(null);
    if (mode!=='friends') setArchives(old=>({...old,[mode]:[]}));
    if (mode==='tourney') { setTourneyHand(null); setTournament(null); }
    setDecisions(old=>({...old,[mode]:undefined}));
    setError(''); setWager(null); setSizing(false);
  }

  async function enter(cmd:'create'|'join',name:string,code:string,capacity:number) {
    setBusy(true); setError('');
    try {
      const key = (cmd==='join' && sessionStorage.getItem(`river-seat-${code}`)) || crypto.randomUUID();
      const next = await request({cmd,name,code,token:key,capacity});
      activeCode.current = next.code;
      sessionStorage.setItem(`river-seat-${next.code}`,key);
      history.replaceState(null,'',inviteUrl(next.code));
      setToken(key); setDecisions(old=>({...old,friends:undefined})); setInitialCode(next.code); setDisconnected(false); applyRoom(next);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not connect.'); }
    finally { setBusy(false); }
  }

  async function update(cmd:'deal'|'action',action?:Action,target?:number) {
    setError('');
    if (training) {
      try {
        const setTable = mode==='solo' ? setSolo : setTourneyHand;
        if (cmd==='deal') {
          if (!table && !displayName) { setError('Enter your name before playing.'); return; }
          if (table && (!finished || (mode==='tourney' && !scored))) return;
          if (table) {
            const entry = completedHand(table,currentRound);
            setArchives(old=>({...old,[mode]:[entry,...old[mode]]}));
          }
          if (mode==='solo') setSolo(deal(names,solo ?? undefined));
          else if (!tournament) {
            const next = newTournament(size,hands,displayName);
            setTournament(next);
            setTourneyHand(deal(next.matches[0].entrants.map(p=>p.name),undefined,roundBlinds[0]));
          } else if (scored) {
            if (!roundDone) setTourneyHand(deal(names,tourneyHand ?? undefined,roundBlinds[stage]));
            else if (canAdvance) {
              const next = advanceRound(tournament);
              if (!next) return;
              setTournament(next);
              setTourneyHand(deal(next.matches[next.heroTable].entrants.map(p=>p.name),undefined,roundBlinds[next.stage]));
            }
          }
          setDecisions(old=>({...old,[mode]:undefined}));
        } else if (table && action) {
          const next = structuredClone(table);
          act(next,0,action,target);
          rememberDecision(action);
          setTable(next);
        }
        setWager(null); setSizing(false);
      } catch (e) { setError(e instanceof Error ? e.message : 'Could not take that action.'); }
      return;
    }
    if (!room) return;
    setBusy(true);
    try {
      const next = await request({cmd,code:room.code,token,revision:room.revision,action,amount:target});
      if (action) rememberDecision(action);
      if (cmd==='deal') setDecisions(old=>({...old,friends:undefined}));
      applyRoom(next);
      setWager(null); setSizing(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not connect.'); }
    finally { setBusy(false); }
  }

  function backToSetup() {
    activeCode.current='';
    setRoom(null); setDecisions(old=>({...old,friends:undefined})); setInitialCode(''); setError(''); setDisconnected(false);
    history.replaceState(null,'',appPath);
  }

  return <>
    <header className="page-header"><div className="header-inner">
      <div className="brand"><span className="brand-icon" aria-hidden="true">♠</span><div><h1>Emerald Reign Poker Academy</h1><div className="brand-subtitle">Texas Hold’em <span className="version">v2.5</span></div></div></div>
      <button className="button outline help" onClick={()=>setRules(true)}>How to play</button>
    </div></header>
    <main>
      <nav className="mode-switch" aria-label="Game mode">
        <button aria-pressed={mode==='solo'} onClick={()=>chooseMode('solo')}><span>♠</span> Practice</button>
        <button aria-pressed={mode==='friends'} onClick={()=>chooseMode('friends')}><span>♣</span> Friends</button>
        <button aria-pressed={mode==='tourney'} onClick={()=>chooseMode('tourney')}><span>♦</span> Tourney Mode</button>
      </nav>
      <div className={`layout ${mode==='solo'?'practice-layout':''}`}>
        {mode==='solo' && <OddsPanel table={table} seat={me}/>}
        <section className="game-panel" aria-label={mode==='solo'?'Practice table':mode==='tourney'?'Tournament table':'Friends table'}>
          <div className="panel-head">
            <div><h2>{mode==='solo'?'Practice table':mode==='tourney'?'Tournament table':'Friends table'}</h2><p>{mode==='solo'?`${table?.seats[0].name ?? (displayName || 'Your seat')} + ${size-1} computer players`:mode==='tourney'?roundNames[stage]:room?`Private table · up to ${room.capacity} players`:'Private table · 3–8 players'}</p></div>
            <div className="hand-label">{table && `Hand ${table.hand}${mode==='tourney'?` / ${hands}`:''} · `}${blinds[0]} / ${blinds[1]} blinds</div>
          </div>
          {mode!=='friends' && <Controls mode={mode} size={size} setSize={n=>setSizes(old=>({...old,[mode]:n}))} difficulty={difficulty} setDifficulty={n=>setDifficulties(old=>({...old,[mode]:n}))} hands={hands} setHands={setHands} started={Boolean(table)} playing={!!table&&!finished} reset={resetTraining}/>}
          {mode==='friends' && !table ?
            <RoomLobby key={room?.code??initialCode} room={room} initialCode={initialCode} onSubmit={(...args)=>void enter(...args)} onDeal={()=>void update('deal')} busy={busy} onLeave={backToSetup}/> :
            <>
              <PokerTable table={table} me={me} names={names}/>
              <div className="action-area">
                {finished ? <>
                  <div className="result" role="status">{table!.awards.map(award=><strong key={award}>{award}</strong>)}</div>
                  {table!.pots && (table!.pots.length>1 || table!.pots.some(p=>p.winners.length>1)) && <ul className="payouts">{table!.pots.map((p,i)=><li key={i}><strong>{i===0?'Main pot':`Side pot ${i}`} · ${p.amount}</strong><span>{p.winners.length>1?'Split between ':''}{p.winners.map((seat,j)=>`${table!.seats[seat].name} ($${p.payouts[j]})`).join(', ')}</span></li>)}</ul>}
                  {lost && <div className="hand-review"><h3>Post-hand review</h3><p>{decision ? review(decision,table!.seats[me].folded) : table!.seats[me].folded ? 'Folding saved your remaining chips. Check the hand history for the bet you faced and whether anyone had already called it.' : review(undefined,false)}</p></div>}
                  {roundDone && <p className="round-result" role="status">{roundResult}</p>}
                  {mode==='tourney' ? (!roundDone || canAdvance) && <button className="button primary" disabled={!scored} onClick={()=>void update('deal')}>{canAdvance?`Start ${roundNames[stage+1].toLowerCase()}`:'Deal next hand'}</button> :
                    (training||me===0) ? <button className="button primary" disabled={busy} onClick={()=>void update('deal')}>Deal next hand</button> : <p>Waiting for the host to deal the next hand…</p>}
                  {mode==='friends' && <button className="button outline after-hand" onClick={backToSetup}>Back to table setup</button>}
                </> : !table ? <form className="name-deal" onSubmit={event=>{event.preventDefault(); void update('deal');}}>
                  <div><label htmlFor="player-name">Your name</label><input id="player-name" autoComplete="nickname" placeholder="Enter a display name" value={playerName} required maxLength={20} onChange={event=>setPlayerName(event.target.value)}/></div>
                  <button className="button primary" type="submit">{mode==='tourney'?'Start tournament':'Deal first hand'}</button>
                </form> : legal ? <>
                  <div className="action-row">
                    <strong className="turn-label"><span/>Your turn</strong>
                    <div className="actions">
                      <button className="button outline" disabled={busy} onClick={()=>void update('action','fold')}>Fold</button>
                      <button className="button outline" disabled={busy} onClick={()=>void update('action',legal.owed?'call':'check')}>{legal.owed ? `Call $${legal.call}` : 'Check'}</button>
                      {legal.canRaise && <button className="button primary" aria-expanded={sizing} disabled={busy} onClick={()=>setSizing(old=>!old)}>{table.high?'Raise':'Bet'}</button>}
                    </div>
                  </div>
                  {sizing && legal.canRaise && <div className="bet-box">
                    <label htmlFor="bet-amount">{table.high?'Raise to':'Bet amount'} <span>· Min ${legal.min}</span></label>
                    <div className="chip-row">{chips.map((chip,i)=><button key={chip} className={`chip chip-${i}`} disabled={amount>=legal.max} aria-label={`Add $${chip}`} onClick={()=>setWager(Math.min(legal.max,(Number.isFinite(amount)?amount:legal.min)+chip))}>+{chip}</button>)}</div>
                    <div className="inline"><input id="bet-amount" type="number" inputMode="numeric" min={legal.min} max={legal.max} value={Number.isNaN(amount)?'':amount} onChange={e=>setWager(e.target.valueAsNumber)}/><button className="button outline" onClick={()=>setWager(legal.max)}>All-in</button><button className="button primary" disabled={busy||!Number.isSafeInteger(amount)||amount<legal.min||amount>legal.max} onClick={()=>void update('action','raise',amount)}>{table.high?'Raise':'Bet'} ${Number.isFinite(amount)?amount:legal.min}</button></div>
                  </div>}
                </> : <div className="action-row"><span className="quiet" role="status">Waiting for <strong>{table?.seats[table.turn]?.name}</strong>…</span></div>}
              </div>
            </>}
          {mode==='friends' && disconnected && <div className="alert" role="status">Connection interrupted. Trying to reconnect…</div>}
          {error && <div className="alert" role="alert">{error}</div>}
        </section>
        <aside>
          {mode==='tourney' && <TournamentBoard tournament={tournament} size={size} hands={hands}/>}

          <section className="coach-panel">
            <div className="side-head"><h2>Table coach</h2><button className="toggle" type="button" aria-pressed={coach} onClick={()=>setCoach(old=>!old)}>{coach?'On':'Off'}</button></div>
            {coach && <><h3>{mode==='friends'&&!table?'Play together':coachTitle}</h3><p>{mode==='friends'&&!table?'Use the same invite link to sit at one table. Each player sees their own cards.':coachText}</p>{made>=0 && <div className="made-hand"><span>Your best five cards</span><strong>{ranks[made]}</strong></div>}</>}
          </section>
          <HandHistory key={mode==='friends'?room?.code??mode:mode} current={table && !finished ? table : null} entries={historyEntries}/>
        </aside>
      </div>
    </main>
    <Rules open={rules} onClose={()=>setRules(false)}/>
  </>;
}
