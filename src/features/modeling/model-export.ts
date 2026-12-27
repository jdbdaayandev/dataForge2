import {displayType,type ModelTable} from './model-schema';
import type {ForeignKey} from './model-relationships';
type ExportNode={id:string;position:{x:number;y:number};data:ModelTable};
type ExportEdge={source:string;target:string;data?:ForeignKey};
export type DiagramFormat='svg'|'png'|'pdf';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export function diagramSvg(nodes:readonly ExportNode[],edges:readonly ExportEdge[]){
 if(!nodes.length)throw new Error('Add a table before exporting.');
 const boxes=nodes.map(n=>{const rows=n.data.columns.map(c=>`${c.primary?'PK · ':''}${c.name} · ${displayType(c)}`);return {...n,rows,w:Math.max(220,Math.max(n.data.name.length,...rows.map(r=>r.length))*9+24),h:36+rows.length*23+8};});
 if(boxes.some(b=>!Number.isFinite(b.position.x)||!Number.isFinite(b.position.y)))throw new Error('Invalid diagram position.');
 const left=Math.min(...boxes.map(b=>b.position.x))-64,top=Math.min(...boxes.map(b=>b.position.y))-64;
 const width=Math.ceil(Math.max(...boxes.map(b=>b.position.x+b.w))-left+64),height=Math.ceil(Math.max(...boxes.map(b=>b.position.y+b.h))-top+64);
 const byId=new Map(boxes.map(b=>[b.id,b]));
 const lines=edges.map(e=>{const a=byId.get(e.source),b=byId.get(e.target);if(!a||!b)return '';const ax=a.position.x+a.w,ay=a.position.y+18,bx=b.position.x,by=b.position.y+18;const mid=(ax+bx)/2;const path=a===b?`M${ax} ${ay}h24v-40H${bx-24}V${by}H${bx}`:`M${ax} ${ay}H${mid}V${by}H${bx}`;return `<path d="${path}" fill="none" stroke="#64748b" stroke-width="1.5" marker-end="url(#arrow)"/>`;}).join('');
 const tables=boxes.map(b=>`<g transform="translate(${b.position.x} ${b.position.y})"><rect width="${b.w}" height="${b.h}" rx="5" fill="#ffffff" stroke="#64748b"/><rect x="1" y="1" width="${b.w-2}" height="34" rx="4" fill="#e2e8f0"/><text x="12" y="23" font-weight="bold">${esc(b.data.name)}</text>${b.rows.map((r,i)=>`<text x="12" y="${53+i*23}">${esc(r)}</text>`).join('')}</g>`).join('');
 return {width,height,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}"><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="none" stroke="#64748b"/></marker></defs><rect x="${left}" y="${top}" width="${width}" height="${height}" fill="white"/><g font-family="monospace" font-size="13" fill="#172033">${lines}${tables}</g></svg>`};
}
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}}
export async function exportDiagram(nodes:readonly ExportNode[],edges:readonly ExportEdge[],format:DiagramFormat){
 const {svg,width,height}=diagramSvg(nodes,edges);const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
 if(format==='svg'){download(blob,'database-model.svg');return;}
 const scale=Math.min(2,8192/width,8192/height,Math.sqrt(24000000/(width*height)));if(scale<.5)throw new Error('Diagram too large for raster export. Use SVG or arrange tables closer together.');
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable.');const url=URL.createObjectURL(blob);
 try{const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error('Unable to render diagram.'));img.src=url;});ctx.drawImage(img,0,0,canvas.width,canvas.height);}finally{URL.revokeObjectURL(url);}
 if(format==='png'){const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNG encoding failed.')),'image/png'));download(png,'database-model.png');return;}
 const {jsPDF}=await import('jspdf');const pdf=new jsPDF({orientation:width>=height?'landscape':'portrait',unit:'mm',format:'a3'});const pw=pdf.internal.pageSize.getWidth()-20,ph=pdf.internal.pageSize.getHeight()-20;const ratio=Math.min(pw/width,ph/height);pdf.addImage(canvas,'PNG',10,10,width*ratio,height*ratio);download(pdf.output('blob'),'database-model.pdf');
}
