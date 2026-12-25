export type PreviewCell = string | null;
export interface ImportPreview { columns:string[]; rows:PreviewCell[][]; note:string; }
export const MAX_PREVIEW_BYTES=5*1024*1024;
export function parseCsv(text:string, delimiter:string, headers:boolean, maxRows=100):ImportPreview {
    if(![',',';','\t'].includes(delimiter)) throw Error('Invalid delimiter');
    const rows:string[][]=[]; let row:string[]=[]; let field=''; let quoted=false; let closed=false; let started=false;
    const push=()=>{row.push(field);field='';closed=false;started=false;};
    const end=()=>{push();rows.push(row);row=[];};
    text=text.replace(/^\uFEFF/,'');
    for(let i=0;i<text.length;i++){
        const c=text[i];
        if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
        if(c===delimiter){push();continue;}
        if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;end();if(maxRows===100&&rows.length>=101)break; if(rows.length>maxRows+(headers?1:0))throw Error('Too many records');continue;}
        if(closed)throw Error('Unexpected character after quoted field');
        if(c==='"'){if(started)throw Error('Unexpected quote in CSV field');quoted=true;started=true;}else{field+=c;started=true;}
    }
    if(quoted)throw Error('Unclosed quoted field');
    if(row.length||started||closed)end();
    if(!rows.length)throw Error('Empty CSV file');
    const width=rows[0].length;if(width>512)throw Error('Preview supports up to 512 columns');
    if(rows.some(r=>r.length!==width))throw Error('Inconsistent CSV column count in preview');
    if(maxRows!==100&&rows.length>maxRows+(headers?1:0))throw Error('Too many records');
    const columns=headers?rows.shift()!:Array.from({length:width},(_,i)=>`Column ${i+1}`);
    return {columns,rows:rows.slice(0,maxRows),note:'CSV preview only; empty fields are not interpreted as NULL.'};
}
export function parseJson(text:string):ImportPreview {
    const data:unknown=JSON.parse(text.replace(/^\uFEFF/,''));
    if(!Array.isArray(data)||!data.length)throw Error('Expected a non-empty JSON array of objects');
    const sample=data.slice(0,100);
    if(sample.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('Expected JSON objects');
    const columns=[...new Set(sample.flatMap(r=>Object.keys(r)))];
    if(!columns.length||columns.length>512)throw Error('Unsupported column count');
    return {columns,rows:sample.map(r=>columns.map(c=>{if(!Object.prototype.hasOwnProperty.call(r,c))return null;const v=r[c];return v===null?null:typeof v==='string'?v:JSON.stringify(v); })),note:'JSON preview only; numeric literals may lose precision. Use strings for exact large numbers.'};
}
