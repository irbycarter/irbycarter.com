import type { HandRecord, Table } from './poker';

export type RoomView = {
  code:string;
  capacity:number;
  minimum:number;
  names:string[];
  seat:number;
  revision:number;
  table:Table|null;
  history:HandRecord[];
};
