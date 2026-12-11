import { act, completedHand, deal, seatCounts, visibleTable, type HandRecord, type Table } from '../lib/poker';
import type { RoomView } from '../lib/room';

type Room = {capacity?:number; history?:HandRecord[]; players:{name:string; token:string}[]; table:Table|null};
type Row = {state:string; revision:number};
const lifetime = 24 * 60 * 60 * 1000;
const reply = (body:object,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const fail = (error:string,status=400) => reply({error},status);
const codePattern = /^[A-Z2-9]{10}$/;
const tokenPattern = /^[a-f0-9-]{36}$/;

function roomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(10)),v => chars[v%chars.length]).join('');
}

function view(code:string,room:Room,seat:number,revision:number):RoomView {
  return {code, history:room.history ?? [], capacity:room.capacity ?? 4, minimum:room.capacity ? 3 : 2, names:room.players.map(p => p.name), seat, revision, table:room.table ? visibleTable(room.table,seat) : null};
}

export async function handleRoom(request:Request, db?:D1Database) {
  if (!db) return fail('Friends tables are temporarily unavailable.',503);

  try {
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return fail('Invalid request.');
    const payload = await request.text();
    if (payload.length > 2048) return fail('Invalid request.');
    const body = JSON.parse(payload);
    if (!body || typeof body !== 'object' || typeof body.token !== 'string' || !tokenPattern.test(body.token)) return fail('Invalid seat key.');
    const {cmd, token} = body;
    const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g,' ').slice(0,20) : '';
    if ((cmd === 'create' || cmd === 'join') && !name) return fail('Enter a name to take a seat.');

    if (cmd === 'create') {
      const capacity = body.capacity ?? 4;
      if (!seatCounts.includes(capacity)) return fail('Choose a table for 3 to 8 players.');
      const room:Room = {capacity, players:[{name,token}], table:null};
      const now = Date.now();
      await db.prepare('DELETE FROM poker_rooms WHERE updated < ?').bind(now-lifetime).run();
      for (let retry=0; retry<3; retry++) {
        const code = roomCode();
        const result = await db.prepare('INSERT OR IGNORE INTO poker_rooms VALUES (?, ?, 0, ?)').bind(code,JSON.stringify(room),now).run();
        if (result.meta.changes) return reply(view(code,room,0,0));
      }
      return fail('Could not make a room. Try again.',503);
    }

    const code = body.code;
    if (typeof code !== 'string' || !codePattern.test(code)) return fail('Enter a valid 10-character table code.');
    const loaded = await db.prepare('SELECT state, revision FROM poker_rooms WHERE code = ? AND updated >= ?')
      .bind(code,Date.now()-lifetime).first<Row>();
    if (!loaded) return fail('This table could not be found or has expired.',404);
    const room = JSON.parse(loaded.state) as Room;
    let seat = room.players.findIndex(player => player.token === token);
    if (cmd === 'join' && seat === -1) {
      if (room.table) return fail('This game has already started. Ask the host to create a new table.',409);
      if (room.players.length >= (room.capacity ?? 4)) return fail('This table is full.',409);
      if (room.players.some(player => player.name.toLowerCase() === name.toLowerCase())) return fail('That name is already seated. Choose another.');
      seat = room.players.length;
      room.players.push({name,token});
    } else {
      if (seat === -1) return fail('Join this table to take a seat.',403);
      if (cmd === 'state' || cmd === 'join') return reply(view(code,room,seat,loaded.revision));
      if (body.revision !== loaded.revision) return fail('The table moved ahead. Try again.',409);

      if (cmd === 'deal') {
        if (seat !== 0) return fail('The host deals the next hand.',403);
        if (room.players.length < (room.capacity ? 3 : 2)) return fail('Wait for more friends to join before dealing.');
        if (room.table && room.table.turn !== -1) return fail('Finish this hand before dealing again.');
        if (room.table) room.history = [completedHand(room.table),...(room.history ?? [])];
        room.table = deal(room.players.map(player => player.name),room.table ?? undefined);
      } else if (cmd === 'action' && room.table) {
        try { act(room.table,seat,body.action,body.amount); }
        catch (error) { return fail(error instanceof Error ? error.message : 'Invalid move.'); }
      } else {
        return fail('Choose a valid table action.');
      }
    }

    const result = await db.prepare('UPDATE poker_rooms SET state = ?, revision = revision + 1, updated = ? WHERE code = ? AND revision = ?')
      .bind(JSON.stringify(room),Date.now(),code,loaded.revision).run();
    if (!result.meta.changes) return fail('The table moved ahead. Try again.',409);
    return reply(view(code,room,seat,loaded.revision+1));
  } catch (error) {
    if (error instanceof SyntaxError) return fail('Invalid request.');
    console.error('Poker room request failed',error);
    return fail('The table connection failed. Try again in a moment.',503);
  }
}
