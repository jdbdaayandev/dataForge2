import {displayType,type ModelTable} from './model-schema';
export const actions=['RESTRICT','CASCADE','SET NULL','NO ACTION'] as const;
export type ForeignKey={name:string;childColumn:string;parentColumn:string;onDelete:typeof actions[number];onUpdate:typeof actions[number]};
export function validateForeignKey(f:ForeignKey,child:ModelTable,parent:ModelTable,names:string[]):string|null{
 if(!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(f.name))return 'Invalid constraint name.';
 if(names.some(n=>n.toLowerCase()===f.name.toLowerCase()))return 'Constraint name already exists.';
 if(child.engine!=='InnoDB'||parent.engine!=='InnoDB')return 'Both tables must use InnoDB.';
 const c=child.columns.find(c=>c.id===f.childColumn),p=parent.columns.find(c=>c.id===f.parentColumn);
 if(!c||!p)return 'Select existing columns.';
 if(!p.primary||parent.columns.filter(c=>c.primary).length!==1)return 'Select a single-column primary key as the referenced column.';
 if(displayType(c)!==displayType(p)||!['BIGINT','INT','SMALLINT','TINYINT','CHAR','VARCHAR','DECIMAL','DATE','DATETIME','TIMESTAMP','TIME'].includes(c.type))return 'Choose compatible supported column types.';
 if(!actions.includes(f.onDelete)||!actions.includes(f.onUpdate))return 'Invalid referential action.';
 if((f.onDelete==='SET NULL'||f.onUpdate==='SET NULL')&&!c.nullable)return 'SET NULL requires a nullable child column.';
 return null;
}
