export function Progress({value,label='Progress'}:{value:number;label?:string}) {
    const n=Number.isFinite(value)?Math.max(0,Math.min(100,value)):0;
    return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={n} className="hx-progress"><div style={{width:`${n}%`}}/></div>;
}
