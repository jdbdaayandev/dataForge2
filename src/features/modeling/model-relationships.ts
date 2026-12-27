import {displayType,type ModelTable} from './model-schema';
export const actions=['RESTRICT','CASCADE','SET NULL','NO ACTION'] as const;
export type ColumnPair={childColumn:string;parentColumn:string};
export type ForeignKey=ColumnPair & {name:string;pairs?:ColumnPair[];onDelete:typeof actions[number];onUpdate:typeof actions[number]};
export const foreignKeyPairs=(f:ForeignKey):ColumnPair[]=>f.pairs??[{childColumn:f.childColumn,parentColumn:f.parentColumn}];
export function validateForeignKey(f:ForeignKey,child:ModelTable,parent:ModelTable,names:string[]):string|null{
 if(!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(f.name))return 'Invalid constraint name.';
 if(names.some(n=>n.toLowerCase()===f.name.toLowerCase()))return 'Constraint name already exists.';
 if(child.engine!=='InnoDB'||parent.engine!=='InnoDB')return 'Both tables must use InnoDB.';
 if(!actions.includes(f.onDelete)||!actions.includes(f.onUpdate))return 'Invalid referential action.';
 const pairs=foreignKeyPairs(f);
 if(!pairs.length||pairs.length>16)return 'Select 1–16 column pairs.';
 if(new Set(pairs.map(p=>p.childColumn)).size!==pairs.length||new Set(pairs.map(p=>p.parentColumn)).size!==pairs.length)return 'Column pairs must be distinct.';
 const keys=[parent.columns.filter(c=>c.primary).map(c=>c.id),...(parent.indexes??[]).filter(i=>i.unique).map(i=>i.columns)];
 if(!keys.some(k=>k.length===pairs.length&&k.every((id,i)=>id===pairs[i].parentColumn)))return 'Reference a complete primary or unique key in key order.';
 for(const pair of pairs){
 const c=child.columns.find(c=>c.id===pair.childColumn),p=parent.columns.find(c=>c.id===pair.parentColumn);
 if(!c||!p)return 'Select existing columns.';
 if(displayType(c)!==displayType(p)||!['BIGINT','INT','SMALLINT','TINYINT','CHAR','VARCHAR','DECIMAL','DATE','DATETIME','TIMESTAMP','TIME'].includes(c.type))return 'Choose compatible supported column types.';
 if((f.onDelete==='SET NULL'||f.onUpdate==='SET NULL')&&!c.nullable)return 'SET NULL requires all child columns to be nullable.';
 }
 return null;
}
