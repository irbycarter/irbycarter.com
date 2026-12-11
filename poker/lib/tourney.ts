import { deal, playBot, type Blinds, type Table } from './poker';

export const roundNames = ['Qualifiers','Semifinals','Final'];
export const roundBlinds:Blinds[] = [[2,5],[5,10],[10,20]];
export const handChoices = [6,10,15];

// 840 is divisible by every possible split from one to eight players.
const pointScale = 840;

const otherNames = [
  'Maya','Theo','Iris','Jules','Nico','Rae','Sam','Kai',
  'Jin','Zoe','Max','Nina','Dev','Sol','Alex','Mina',
  'Bea','Leo','Jae','Ari','Noa','Tess','Remy','Eli',
  'Ada','Cleo','Ivo','Liv','Bo','Finn','Ida','Mo',
];

export type Entrant = {name:string; seed:number; points:number; outright:number; draw:number};
type Match = {entrants:Entrant[]; table?:Table};
export type Tournament = {stage:number; hands:number; heroTable:number; matches:Match[]};

export function newTournament(size:number, hands:number, playerName:string):Tournament {
  const field = [playerName,...otherNames.filter(name=>name.toLowerCase()!==playerName.toLowerCase())].slice(0,4*size).map((name,seed)=>({name,seed,points:0,outright:0,draw:Math.random()}));
  return {stage:0,hands,heroTable:0,matches:Array.from({length:4},(_,i)=>({entrants:field.slice(i*size,(i+1)*size)}))};
}

export function standings(entrants:Entrant[]) {
  return [...entrants].sort((a,b)=>b.points-a.points || b.outright-a.outright || a.draw-b.draw || a.seed-b.seed);
}

export function scoreHand(entrants:Entrant[], table:Table):Entrant[] {
  const winners = table.pots?.[0]?.winners ?? [];
  return entrants.map((entrant,i)=>({
    ...entrant,
    points:entrant.points+(winners.includes(i) ? pointScale/winners.length : 0),
    outright:entrant.outright+Number(winners.length===1 && winners[0]===i)
  }));
}

export function completeHand(tournament:Tournament, hero:Table, difficulty:number):Tournament {
  const blinds = roundBlinds[tournament.stage];
  return {...tournament,matches:tournament.matches.map((match,i)=>{
    const table = i===tournament.heroTable ? hero : deal(match.entrants.map(p=>p.name),match.table,blinds);
    if (i!==tournament.heroTable) while (table.turn>=0) playBot(table,difficulty,tournament.stage);
    return {table,entrants:scoreHand(match.entrants,table)};
  })};
}

export function advanceRound(tournament:Tournament):Tournament|null {
  if (tournament.stage>=roundNames.length-1) return null;
  const qualified = tournament.matches.flatMap(match=>standings(match.entrants).slice(0,2));
  if (!qualified.some(entrant=>entrant.seed===0)) return null;
  const field = qualified.map(entrant=>({...entrant,points:0,outright:0}));
  const matches = Array.from({length:field.length/4},(_,i)=>({entrants:field.slice(i*4,(i+1)*4)}));
  const heroTable = matches.findIndex(match=>match.entrants.some(entrant=>entrant.seed===0));
  const hero = matches[heroTable].entrants;
  const index = hero.findIndex(entrant=>entrant.seed===0);
  [hero[0],hero[index]] = [hero[index],hero[0]];
  return {...tournament,stage:tournament.stage+1,matches,heroTable};
}

export function displayPoints(points:number) {
  return (points/pointScale).toLocaleString('en-US',{maximumFractionDigits:2});
}
