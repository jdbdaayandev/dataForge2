export type CounterRow = {name:string;value:string};
export type Sample = {at:number; values:Map<string,number>};
export function sample(rows:CounterRow[],at:number):Sample {
 return {at,values:new Map(rows.filter(r=>/^\d+$/.test(r.value)).map(r=>[r.name.toLowerCase(),Number(r.value)]).filter(([,v])=>Number.isSafeInteger(v)) as [string,number][])};
}
export function rate(previous:Sample|undefined,current:Sample,key:string):number|null {
 if(!previous || current.at<=previous.at)return null;
 const a=previous.values.get(key),b=current.values.get(key),u=previous.values.get('uptime'),v=current.values.get('uptime');
 if(a===undefined||b===undefined||u===undefined||v===undefined||v<u||b<a)return null;
 return (b-a)*1000/(current.at-previous.at);
}
export function ratio(a:number|undefined,b:number|undefined):number|null {
 return a===undefined||b===undefined||b<=0?null:100*a/b;
}

/** Interval efficiency, not lifetime averages. Missing/reset counters stay unknown. */
export function intervalRatio(previous:Sample|undefined,current:Sample,numerator:string,denominator:string,invert=false):number|null {
 const a=rate(previous,current,numerator),b=rate(previous,current,denominator);
 if(a===null||b===null||b<=0||a>b)return null;
 return 100*(invert?1-a/b:a/b);
}
export function advancedMetrics(previous:Sample|undefined,current:Sample){
 return {
  bufferHit:intervalRatio(previous,current,'innodb_buffer_pool_reads','innodb_buffer_pool_read_requests',true),
  threadHit:intervalRatio(previous,current,'threads_created','connections',true),
  diskTemp:intervalRatio(previous,current,'created_tmp_disk_tables','created_tmp_tables'),
  slow:rate(previous,current,'slow_queries'),
  locks:rate(previous,current,'table_locks_waited'),
  aborted:rate(previous,current,'aborted_connects'),
  abortedClients:rate(previous,current,'aborted_clients'),
 };
}
