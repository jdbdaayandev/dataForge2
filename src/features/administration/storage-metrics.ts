export type StorageRow = {schema:string;name:string;engine:string;data:string|null;indexes:string|null;free:string|null;rows:string|null};
export function bytes(value:string|null):bigint|null { return value!==null && /^\d+$/.test(value)?BigInt(value):null; }
export function total(r:StorageRow):bigint|null { const d=bytes(r.data),i=bytes(r.indexes);return d===null||i===null?null:d+i; }
export function sum(values:(bigint|null)[]):bigint|null { return values.some(v=>v===null)?null:values.reduce<bigint>((a,v)=>a+(v??BigInt(0)),BigInt(0)); }
export function format(v:bigint|null):string { if(v===null)return '—'; const units=['B','KiB','MiB','GiB','TiB','PiB'];let scale=BigInt(1),i=0;while(i<units.length-1&&v>=scale*BigInt(1024)){scale*=BigInt(1024);i++;}return i===0?`${v} B`:`${v/scale}.${((v%scale)*BigInt(100)/scale).toString().padStart(2,'0')} ${units[i]}`; }
export function ratio(a:bigint|null,b:bigint|null):string {return a===null||b===null||b===BigInt(0)?'—':`${Number(a*BigInt(10000)/b)/100}%`;}

export function recommendation(r:StorageRow):string {
 const f=bytes(r.free), t=total(r), i=bytes(r.indexes);
 if(f!==null && t!==null && t>BigInt(0) && f>=BigInt(64)*BigInt(1024)*BigInt(1024) && f*BigInt(5)>=t) return 'Review reported free space';
 if(i!==null && t!==null && t>BigInt(0) && i*BigInt(2)>=t) return 'Review index usage';
 return 'No threshold triggered';
}
export function delta(current:bigint|null, previous:bigint|null):string {
 if(current===null||previous===null)return '—';
 const d=current-previous;return d===BigInt(0)?'0 B':`${d>BigInt(0)?'+':'−'}${format(d>BigInt(0)?d:-d)}`;
}
