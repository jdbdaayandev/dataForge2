import {validateEndpoints,type MigrationPlan} from './migration-plan';
export function quoteMigrationIdentifier(value:string):string {
 if(!value.trim()||[...value].length>64||/[\x00-\x1f\x7f]/.test(value))throw Error('Invalid identifier.');
 return '`'+value.replace(/`/g,'``')+'`';
}
export function reviewLiveRequest(plan:MigrationPlan,sourceTable:string,targetTable:string,sourceColumns:readonly {name:string;dataType:string;generated:boolean}[],targetColumns:readonly {name:string;dataType:string;generated:boolean}[]){
 validateEndpoints(plan.source,plan.target);
 if(plan.mode!=='data'||plan.tables.length!==1||plan.tables[0]!==sourceTable)throw Error('Select Data only and exactly one table.');
 if(plan.source.database.toLowerCase()===plan.target.database.toLowerCase())throw Error('Database names must differ.');
 for(const e of [plan.source,plan.target])if(['mysql','sys','information_schema','performance_schema'].includes(e.database.toLowerCase()))throw Error('System schemas are blocked.');
 if(!sourceColumns.length||sourceColumns.length>64||sourceColumns.length!==targetColumns.length||sourceColumns.some((c,i)=>c.generated||targetColumns[i].generated||c.name!==targetColumns[i].name||c.dataType.toLowerCase()!==targetColumns[i].dataType.toLowerCase()||!/^(tinyint|smallint|mediumint|int|bigint)(\(\d+\))?( unsigned)?( zerofill)?$/i.test(c.dataType)))throw Error('All columns must be matching ordered integer columns.');
 const columns=sourceColumns.map(c=>{quoteMigrationIdentifier(c.name);return c.name;});
 if(new Set(columns.map(c=>c.toLowerCase())).size!==columns.length)throw Error('Duplicate columns.');
 quoteMigrationIdentifier(sourceTable);quoteMigrationIdentifier(plan.source.database);
 const confirmation=quoteMigrationIdentifier(plan.target.database)+'.'+quoteMigrationIdentifier(targetTable);
 return {source:plan.source,target:plan.target,sourceTable,targetTable,columns,batchSize:500,confirmation};
}
