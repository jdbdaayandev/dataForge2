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
