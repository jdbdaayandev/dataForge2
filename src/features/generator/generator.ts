export const kinds = ['sequence','first_name','last_name','full_name','email','city','integer','amount','date','boolean','text','uuid','mobile','list','constant','bcrypt_test_password','username','datetime','age_from_birth','updated_from_created','end_from_start','total_from_quantity'] as const;
export type Kind = typeof kinds[number];
export type Field = {name:string;kind:Kind;rules?:Rules};
export type Rules={min?:string;max?:string;precision?:string;start?:string;end?:string;values?:string;nullPercent?:string;emailDomain?:string;emailFormat?:string;passwordHash?:string};
export type Cell=string|number|null;
export type Config = {table:string;schema?:string;rows:number;seed:number;fields:Field[]};
export const TEST_PASSWORD_HASH = '$2y$12$8rD1boVvimvTb1WkSM0/pOC.DGjiGd/NixKEvKotZVR7115s3e4vK';
const first=['Juan','Maria','Jose','Ana','Miguel','Isabel','Ramon','Luz','Paolo','Sofia'];
const last=['Santos','Reyes','Cruz','Garcia','Mendoza','Bautista','Ramos','Flores','Aquino','Villanueva'];
const cities=['Quezon City','Manila','Iloilo City','Cebu City','Davao City','Malolos','Bacolod','Baguio'];
export const MAX_ROWS=5_000_000;
export function validate(c:Config){const id=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;if(!id.test(c.table)||(c.schema!==undefined&&!id.test(c.schema)))throw Error('Invalid table name.');if(!Number.isInteger(c.rows)||c.rows<1||c.rows>MAX_ROWS)throw Error('Rows must be 1–5,000,000.');if(!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295)throw Error('Seed must be an unsigned 32-bit integer.');if(!c.fields.length||c.fields.length>32||c.fields.some(f=>!id.test(f.name)||!kinds.includes(f.kind))||new Set(c.fields.map(f=>f.name.toLowerCase())).size!==c.fields.length)throw Error('Provide 1–32 valid, unique columns.');for(const f of c.fields)checkRules(f); correlationPlan(c);}
const numeric=(v:string|undefined,fallback:number)=>v===undefined?fallback:v.trim()===''?NaN:Number(v);
const day=(v:string)=>{const t=Date.parse(v+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==v)throw Error('Invalid date: '+v);return t;};
function checkRules(f:Field){const r=f.rules??{};if(f.kind==='email'){const d=r.emailDomain??'example.com';if(d.length>35||! /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(d))throw Error(f.name+': invalid email domain (maximum 35 characters).');if(!['full','initial','sequence'].includes(r.emailFormat??'full'))throw Error(f.name+': invalid email format.');}if(f.kind==='bcrypt_test_password'&&r.passwordHash!==undefined&&!/^\$2[aby]\$(?:0[4-9]|1[0-6])\$[./A-Za-z0-9]{53}$/.test(r.passwordHash))throw Error(f.name+': provide a 60-character bcrypt hash with cost 04–16.');const n=numeric(r.nullPercent,0);if(!Number.isFinite(n)||n<0||n>100)throw Error(f.name+': NULL percentage must be 0–100.');if(f.kind==='integer'||f.kind==='amount'){const p=f.kind==='integer'?0:numeric(r.precision,2),a=numeric(r.min,0),b=numeric(r.max,f.kind==='integer'?9999:9999.99);if(!Number.isInteger(p)||p<0||p>6||!Number.isFinite(a)||!Number.isFinite(b)||a>b||Math.abs(a)>1e9||Math.abs(b)>1e9||!Number.isSafeInteger(Math.round(a*10**p))||!Number.isSafeInteger(Math.round(b*10**p))||Math.ceil(a*10**p)>Math.floor(b*10**p))throw Error(f.name+': invalid numeric range or precision.');}if((f.kind==='date'||f.kind==='datetime')&&day(r.start??'2020-01-01')>day(r.end??'2025-12-31'))throw Error(f.name+': reversed date range.');if(f.kind==='list'||f.kind==='constant'){const v=r.values??'';if(v.length>4096||/[^\P{C}\n]/u.test(v)||v.includes('\\')||(f.kind==='list'&&!v.split('\n').some(x=>x.trim())))throw Error(f.name+': invalid custom values (no control characters or backslashes).');}}
// Explicit derived kinds avoid changing unrelated integer or date columns.
function correlationPlan(c:Config):((row:Cell[])=>void)[]{
 const find=(names:string[],allowed:Kind[])=>{const matches=c.fields.map((f,i)=>({f,i})).filter(({f})=>names.includes(f.name.toLowerCase())&&allowed.includes(f.kind));if(matches.length!==1)throw Error('Expected one source column: '+names.join(' / '));return matches[0].i;};
 const today=new Date().toISOString().slice(0,10);
 return c.fields.flatMap((f,i)=>{
  if(f.kind==='age_from_birth'){
   const j=find(['birth_date','birthdate','date_of_birth','dob'],['date']);const source=c.fields[j];
   if(day(source.rules?.end??'2025-12-31')>day(today))throw Error('Birth date range cannot extend into the future.');
   return [(row:Cell[])=>{const v=row[j];if(v===null){row[i]=null;return;}const b=String(v);row[i]=Number(today.slice(0,4))-Number(b.slice(0,4))-(today.slice(5)<b.slice(5)?1:0);}];
  }
  if(f.kind==='updated_from_created'||f.kind==='end_from_start'){
   const j=find(f.kind==='updated_from_created'?['created_at','created_date']:['start_date','start_at'],['date','datetime']);
   return [(row:Cell[])=>{row[i]=row[j];}];
  }
  if(f.kind==='total_from_quantity'){
   const q=find(['quantity','qty'],['integer']),p=find(['unit_price'],['amount']);
   const qr=c.fields[q].rules??{},pr=c.fields[p].rules??{};const precision=numeric(pr.precision,2),scale=10**precision;
   const maxQ=Math.max(Math.abs(numeric(qr.min,0)),Math.abs(numeric(qr.max,9999))),maxP=Math.max(Math.abs(numeric(pr.min,0)),Math.abs(numeric(pr.max,9999.99)));
   if(maxQ*Math.ceil(maxP*scale)>Number.MAX_SAFE_INTEGER)throw Error('Total amount exceeds safe numeric precision.');
   return [(row:Cell[])=>{row[i]=row[q]===null||row[p]===null?null:Number(row[q])*Math.round(Number(row[p])*scale)/scale;}];
  }
  return [];
 });
}
export function* generate(c:Config):Generator<Cell[]>{validate(c);const plan=correlationPlan(c);let state=c.seed>>>0;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};const pick=(a:string[])=>a[Math.floor(random()*a.length)];for(let i=1;i<=c.rows;i++){const f=pick(first),l=pick(last);const row:Cell[]=c.fields.map(({kind,rules:r={}}):Cell=>{if(numeric(r.nullPercent,0)>0&&random()*100<numeric(r.nullPercent,0))return null;switch(kind){case 'sequence':return i;case 'first_name':return f;case 'last_name':return l;case 'full_name':return `${f} ${l}`;case 'email':{const local=r.emailFormat==='initial'?`${f[0]}${l}${i}`:r.emailFormat==='sequence'?`user${i}`:`${f}.${l}${i}`;return `${local.toLowerCase()}@${(r.emailDomain??'example.com').toLowerCase()}`;}case 'bcrypt_test_password':return r.passwordHash??TEST_PASSWORD_HASH;case 'username':return `${f[0].toLowerCase()}${l.toLowerCase()}${i}`;case 'city':return pick(cities);case 'integer':case 'amount':{const p=kind==='integer'?0:numeric(r.precision,2),scale=10**p,a=Math.ceil(numeric(r.min,0)*scale),b=Math.floor(numeric(r.max,kind==='integer'?9999:9999.99)*scale);return (a+Math.floor(random()*(b-a+1)))/scale;}case 'age_from_birth':case 'updated_from_created':case 'end_from_start':case 'total_from_quantity':return null;case 'date':case 'datetime':{const a=day(r.start??'2020-01-01'),b=day(r.end??'2025-12-31');const date=new Date(a+Math.floor(random()*((b-a)/86400000+1))*86400000).toISOString().slice(0,10);return kind==='datetime'?date+' 00:00:00':date;}case 'boolean':return random()<.5?0:1;case 'text':return `Synthetic record ${i}`;case 'uuid':return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,ch=>{const n=Math.floor(random()*16);return (ch==='x'?n:(n&3)|8).toString(16);});case 'mobile':return '09'+String(Math.floor(random()*1e9)).padStart(9,'0');case 'list':return pick((r.values??'').split('\n').map(v=>v.trim()).filter(Boolean));case 'constant':return r.values??'';}});for(const apply of plan)apply(row);yield row;}}
const literal=(v:Cell)=>v===null?'NULL':typeof v==='number'?String(v):`'${v.replace(/'/g,"''")}'`;
export function* sqlBatches(c:Config):Generator<string>{validate(c);const prefix=`INSERT INTO ${c.schema?`\`${c.schema}\`.`:""}\`${c.table}\` (${c.fields.map(f=>`\`${f.name}\``).join(', ')}) VALUES\n`;let batch:string[]=[];for(const row of generate(c)){batch.push(`(${row.map(literal).join(', ')})`);if(batch.length===500){yield prefix+batch.join(',\n')+';\n';batch=[];}}if(batch.length)yield prefix+batch.join(',\n')+';\n';}
